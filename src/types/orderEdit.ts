/**
 * Types for Order Manual Edit microservice (lorder)
 * Base Path: /order
 */

export interface ParentOrderDto {
  id: number;
  clientId: number;
  clientName?: string;
  businessUnitId?: number;
  businessUnitName?: string;
  programId?: number;
  programCode?: string;
  programName?: string;
  clientOrderNo: string;
  orderRefNo: string;
  orderDate?: string;
  orderDateTime?: string;
  poNumber?: string;
  poDate?: string;
  customerFirstName: string;
  customerLastName?: string;
  mobile: string;
  alternateMobile?: string;
  email?: string;
  addressLine1: string;
  addressLine2?: string;
  addressLine3?: string;
  addressLine4?: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
  country?: string;
  redemptionPoint?: number;
  redemptionAmount?: number;
  orderStatus?: number;
  orderStatusName?: string;
  isHold?: boolean;
  holdReason?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ParentOrderUpdateRequest {
  clientId?: number;
  businessUnitId?: number;
  programId?: number;
  programCode?: string;
  programName?: string;
  clientOrderNo: string;
  orderRefNo?: string;
  orderDate?: string;
  orderDateTime?: string;
  poNumber?: string;
  poDate?: string;
  customerFirstName: string;
  customerLastName?: string;
  mobile: string;
  alternateMobile?: string;
  email?: string;
  addressLine1: string;
  addressLine2?: string;
  addressLine3?: string;
  addressLine4?: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
  country?: string;
  redemptionPoint?: number;
  redemptionAmount?: number;
  orderStatus?: number;
  isHold?: boolean;
}

export interface ChildOrderDto {
  id: number;
  parentOrderId: number;
  clientId?: number;
  currentExecutionId?: number;
  productId?: number;
  productCode?: string;
  productName?: string;
  clientProductCode?: string;
  clientProductName?: string;
  quantity: number;
  fulfilledQty?: number;
  pendingQty?: number;
  isPreorder?: boolean;
  isExternal?: boolean;
  clientUnitPrice?: number;
  clientUnitCourierPrice?: number;
  lakeeUnitPrice?: number;
  lakeeUnitCourierPrice?: number;
  commissionPercentage?: number;
  discountPercentage?: number;
  taxableAmount?: number;
  taxAmount?: number;
  taxPercentage?: number;
  totalAmount?: number;
  hsnCode?: string;
  pricingSource?: number;
  predefinedCost?: number;
  averageCourierPrice?: number;
  orderLineStatus?: number;
  orderLineStatusName?: string;
  isHold?: boolean;
  holdReason?: string;
  isAdhoc?: boolean;
  invoiceNumber?: string;
  invoiceDate?: string;
}

export interface ChildOrderUpdateRequest {
  parentOrderId: number;
  clientId?: number;
  currentExecutionId?: number;
  productId?: number;
  productCode?: string;
  productName?: string;
  clientProductCode?: string;
  clientProductName?: string;
  quantity: number;
  fulfilledQty?: number;
  pendingQty?: number;
  isPreorder?: boolean;
  isExternal?: boolean;
  clientUnitPrice?: number;
  clientUnitCourierPrice?: number;
  lakeeUnitPrice?: number;
  lakeeUnitCourierPrice?: number;
  commissionPercentage?: number;
  discountPercentage?: number;
  taxableAmount?: number;
  taxAmount?: number;
  taxPercentage?: number;
  totalAmount?: number;
  hsnCode?: string;
  pricingSource?: number;
  predefinedCost?: number;
  averageCourierPrice?: number;
  orderLineStatus?: number;
  isHold?: boolean;
  holdReason?: string;
  isAdhoc?: boolean;
  invoiceNumber?: string;
  invoiceDate?: string;
}

export interface OrderEditRowItem {
  parentOrder: ParentOrderDto;
  childOrders: ChildOrderDto[];
  primaryChild?: ChildOrderDto;
}

export interface OrderEditTemplateRequestDto {
  fields: string[];
  childOrderRefNos?: string[];
  prepopulateAll?: boolean;
}

export interface OrderBulkUpdateStreamItem {
  childOrderRefNo: string;
  success: boolean;
  message: string;
}

export interface PoUploadResponseData {
  uploadId: string;
  totalRows: number;
  passedCount: number;
  failedCount: number;
  totalCount?: number;
  passCount?: number;
  failCount?: number;
  status?: string;
}

export interface PoUploadPreviewRow {
  rowNumber: number;
  clientOrderNo: string;
  poNumber: string;
  status: 'PASSED' | 'FAILED';
  errorMessage?: string;
}
