/**
 * External Fulfillment Types & Interfaces
 * Specification based on Lakee ERP lorder /order/external-fulfillment
 */

export enum ExternalFulfillmentType {
  EXTERNAL_SUPPLIER = 1,
  ECOMMERCE_DIRECT = 2,
}

export enum FulfillmentSource {
  INTERNAL = 1,
  EXTERNAL_VENDOR = 2,
  AMAZON = 3,
  FLIPKART = 4,
}

export enum ExternalExecutionStatus {
  ACCEPTED = 2,
  STOCK_ASSIGNED = 3,
  COURIER_ASSIGNED = 4,
  AWB_ASSIGNED = 5,
  DELIVERED = 7,
}

export interface MarkExternalFulfillmentRequestDto {
  externalFulfillmentType: number; // 1 = EXTERNAL_SUPPLIER, 2 = ECOMMERCE_DIRECT
  fulfillmentSource: number; // 1 = INTERNAL, 2 = EXTERNAL_VENDOR, 3 = AMAZON, 4 = FLIPKART
  courierId?: number; // Optional (defaults to 1 = External Courier)
  externalCourierName?: string | null;
  awbNumber?: string | null; // Optional AWB tracking number
  remarks?: string | null;
}

export interface MarkExternalFulfillmentResponseDto {
  executionId: number;
  executionRefNo: string;
  packRefNo?: string | null;
  executionStatus: number;
  isExternalFulfillment: boolean;
  externalFulfillmentType: number;
  fulfillmentSource: number;
  courierId?: number | null;
  awbNumber?: string | null;
  remarks?: string | null;
}

export interface UpdateExternalShippingParams {
  awbNumber: string;
  courierId: number; // Defaults to 1L
  externalCourierName?: string;
}

export interface ExternalBulkUploadData {
  totalCount: number;
  passCount: number;
  failCount: number;
  errors?: string[];
}

export interface ExternalBulkUploadResponse {
  success: boolean;
  message: string;
  data: ExternalBulkUploadData;
  timestamp?: string;
}

export interface ApiResponse<T = any> {
  success: boolean;
  message: string;
  data: T;
  timestamp?: string;
}

export interface BrandSummary {
  brandId: number;
  brandName: string;
  description?: string | null;
  logoUrl?: string | null;
  email?: string | null;
  ccEmails?: string | null;
  ccEmail?: string | null;
  status?: number | string | boolean;
}

export interface BrandDetail {
  brandId: number;
  brandName: string;
  description?: string | null;
  logoUrl?: string | null;
  email?: string | null;
  ccEmail?: string | null;
  ccEmails?: string | null;
  status?: number | string | boolean;
}

export interface PendingExternalOrdersParams {
  brandId?: number | string;
  clientId?: number | string;
  businessUnitId?: number | string;
  shipMode?: string; // 'DP' | 'SURFACE'
  executionStatus?: number | string;
  externalFulfillmentType?: number | string;
  assignedDateFrom?: string; // YYYY-MM-DD (courier_assign_date)
  assignedDateTo?: string; // YYYY-MM-DD (courier_assign_date)
  orderDateFrom?: string; // YYYY-MM-DD (parent_order.order_date)
  orderDateTo?: string; // YYYY-MM-DD (parent_order.order_date)
  pendingAwbOnly?: boolean;
  emailSent?: boolean;
  executionRefNo?: string;
  packRefNo?: string;
  awbNumber?: string;
}

export interface SendToSupplierParams {
  brandId?: number | string;
  clientId?: number | string;
  shipMode?: string;
  assignedDateFrom?: string;
  assignedDateTo?: string;
  pendingAwbOnly?: boolean;
  executionIds?: number[];
}

export interface SupplierDispatchSummaryDto {
  totalOrdersBatched: number;
  batchesCreated: number;
  batchNumbers: string[];
  emailsDispatched: string[];
  skippedBrandsNoEmail: string[];
}

export interface ExternalSupplierBatchLog {
  id: number;
  batchNo: string;
  brandId?: number | null;
  brandName?: string | null;
  orderCount: number;
  recipientEmail?: string | null;
  ccEmails?: string | null;
  excelFilePath?: string | null;
  emailStatus: 'PENDING' | 'SENT' | 'FAILED' | 'SKIPPED' | string;
  errorMessage?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface ExternalOrderItem {
  id: string;
  executionId: number;
  executionRefNo: string;
  packRefNo?: string | null;
  clientOrderNo?: string | null;
  orderRefNo?: string | null;
  productCode?: string | null;
  productName?: string | null;
  clientProductCode?: string | null;
  clientProductName?: string | null;
  quantity: number;
  shipMode?: string | null;
  customerName?: string | null;
  addr1?: string | null;
  addr2?: string | null;
  addr3?: string | null;
  addr4?: string | null;
  mobile?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  isExternalFulfillment: boolean;
  externalFulfillmentType: number; // 1 = Supplier, 2 = Direct
  fulfillmentSource: number; // 2 = Vendor, 3 = Amazon, 4 = Flipkart
  courierId?: number | null;
  courierName?: string | null;
  externalCourierName?: string | null;
  courierAssignDate?: string | null;
  awbNumber?: string | null;
  executionStatus: number;
  executionStatusName?: string;
  batchNo?: string | null;
  emailSent?: boolean | null;
  clientName?: string | null;
  businessUnitName?: string | null;
  brandId?: number | null;
  brandName?: string | null;
  brandDescription?: string | null;
  brandLogoUrl?: string | null;
  brandEmail?: string | null;
  brandCcEmails?: string | null;
  supplierId?: number | null;
  supplierCode?: string | null;
  supplierName?: string | null;
  sentDate?: string | null;
  awbAssignDate?: string | null;
  deliveryDate?: string | null;
  remarks?: string | null;
  orderDate?: string | null;
}
