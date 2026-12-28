export interface InvoiceListItem {
  executionId: number;
  invoiceId: number;
  invoiceNumber: string;
  clientId: number;
  clientName: string;
  clientOrderNo: string;
  orderDate: string;
  orderRefNo?: string;
  packRefNo?: string;
  productId: number;
  productCode: string;
  productName: string;
  alternateProductName?: string;
  quantity: number;
  preorderDate?: string;
  awbDate?: string;
  weight?: number;
  totalWeight?: number;
  length?: number;
  breadth?: number;
  height?: number;
  rate?: number;
  totalRate?: number | null;
  courierId?: number;
  courierCode?: string;
  courierName?: string;
  shipMode?: string;
  awbNumber?: string;
  routingCode?: string;
  consigneeName?: string;
  consigneeAddressLine1?: string;
  consigneeAddressLine2?: string;
  consigneeAddressLine3?: string;
  consigneeAddressLine4?: string;
  consigneeCity?: string;
  consigneeState?: string;
  consigneePincode?: string;
  consigneeMobile?: string;
  consigneePhone?: string;
  consigneeEmail?: string;
  otherDetails?: string;
  invoiceStatus?: string;
  isInvoiceListPrinted?: boolean;
}

export interface InvoiceListFilterParams {
  searchQuery?: string;
  clientId?: string;
  courierCode?: string;
  shipMode?: string;
  printedStatus?: string;
}

export interface PendingInvoiceGroupItem {
  groupId: number;
  groupName: string;
  subGroup?: string;
  groupKey?: string;
  pendingCount: number;
}

export interface InvoiceBatchItem {
  rowKey?: string;
  id?: number;
  batchId: number;
  batchNo: string;
  recordCount: number;
  groupId: number;
  groupName: string;
  clientId: number;
  clientName: string;
  createdAt: string;
  hasPackingSlip?: boolean;
}

export interface InvoiceBatchFilterParams {
  startDate?: string;
  endDate?: string;
  groupId?: number | string;
  clientId?: number | string;
}

export interface ReprintBatchPayload {
  batchNos: string[];
}

export interface ValidateIdentifiersPayload {
  identifiers: string[];
}

export interface ValidReprintItem {
  identifier: string;
  matchedBy: string;
  invoiceId?: number;
  invoiceNumber?: string;
  packRefNo?: string;
  executionRefNo?: string;
  orderRefNo?: string;
  clientOrderNo?: string;
  awbNumber?: string;
  batchNo?: string;
  clientId?: number;
  clientName?: string;
  [key: string]: any;
}

export interface InvalidReprintItem {
  identifier: string;
  reason: string;
}

export interface ValidateIdentifiersResponseData {
  totalSubmitted: number;
  validCount: number;
  invalidCount: number;
  validItems: ValidReprintItem[];
  invalidItems: InvalidReprintItem[];
}

export interface ReprintRequestPayload {
  type?: string;
  values?: string[];
  identifiers?: string[];
  packRefNos?: string[];
  awbNumbers?: string[];
  executionRefNos?: string[];
  orderRefNos?: string[];
  invoiceNumbers?: string[];
  batchNos?: string[];
  [key: string]: any;
}

export type InvoicePrintLayoutFormat = '1x1' | '1x4' | 'multi' | 'thermal-4x6';
export type InvoiceDocType = 'challan' | 'invoice';

export interface ClientShipModePendingItem {
  clientId: number;
  clientName: string;
  shipMode: string;
  pendingCount: number;
}

export interface BatchPrintRequestPayload {
  packRefNos?: string[];
  awbNumbers?: string[];
  executionRefNos?: string[];
  orderRefNos?: string[];
  invoiceNumbers?: string[];
  batchNos?: string[];
  identifiers?: string[];
  [key: string]: any;
}

export interface WarehouseDispatchQueueItem {
  executionId: number;
  invoiceId?: number;
  invoiceNumber?: string;
  clientId?: number;
  clientName?: string;
  clientOrderNo?: string;
  orderDate?: string;
  orderRefNo?: string;
  packRefNo?: string;
  productId?: number;
  productCode?: string;
  productName?: string;
  quantity?: number;
  courierCode?: string;
  courierName?: string;
  shipMode?: string;
  awbNumber?: string;
  invoiceStatus?: string;
  [key: string]: any;
}

export interface KioskScanHistoryItem {
  id: string;
  timestamp: string;
  identifier: string;
  status: 'SUCCESS' | 'ERROR';
  message: string;
  docType: InvoiceDocType;
  fileName?: string;
}

export interface SingleOrderPrintHistoryItem {
  id: string;
  timestamp: string;
  identifier: string;
  format: InvoicePrintLayoutFormat;
  docType: InvoiceDocType;
  status: 'SUCCESS' | 'ERROR';
  message: string;
  fileName?: string;
  blobUrl?: string;
}

export interface PdfPrintJobResponse {
  jobId: string;
  status: 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | string;
  format?: string;
  groupIds?: string;
  docType?: string;
  totalInvoices?: number;
  totalChunks?: number;
  completedChunks?: number;
  filename?: string | null;
  fileSizeBytes?: number | null;
  downloadUrl?: string | null;
  errorMessage?: string | null;
  createdAt?: string | null;
  completedAt?: string | null;
}

export interface SingleReshipInvoiceItem {
  status?: boolean;
  createdBy?: number | null;
  updatedBy?: number | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  id: number;
  invoiceNumber?: string | null;
  executionId: number;
  orderRefNo?: string | null;
  courierId?: number | null;
  courierServiceId?: number | null;
  clientId?: number | null;
  shipMode?: string | null;
  awbNumber?: string | null;
  routingCode?: string | null;
  invoiceStatus?: string | null;
  invoiceBatchId?: number | null;
  packRefNo?: string | null;
  externalCourierName?: string | null;
  courierStatus?: string | null;
  outscanDate?: string | null;
  emailStatus?: string | null;
  consigneeName?: string | null;
  consigneeMobile?: string | null;
  consigneeAddressLine1?: string | null;
  consigneeAddressLine2?: string | null;
  consigneeAddressLine3?: string | null;
  consigneeAddressLine4?: string | null;
  consigneeCity?: string | null;
  consigneeState?: string | null;
  consigneePincode?: string | null;
  productId?: number | null;
  productCode?: string | null;
  productName?: string | null;
  clientProductCode?: string | null;
  clientProductName?: string | null;
  quantity?: number | null;
  clientUnitPrice?: number | null;
  taxableAmount?: number | null;
  taxAmount?: number | null;
  totalAmount?: number | null;
  hsnCode?: string | null;
  taxPercentage?: number | null;
  programId?: number | null;
  businessUnitId?: number | null;
  programName?: string | null;
  programCode?: string | null;
  clientOrderNo?: string | null;
  orderDate?: string | null;
  executionRefNo?: string | null;
  reprintCount?: number | null;
  isInvoiceListPrinted?: boolean;
  isSingleReship?: boolean;
  isAdhoc?: boolean;
  isHold?: boolean;
  isPreorder?: boolean;
  isExternalFulfillment?: boolean;
  invoiceType?: string | null;
  courierName?: string | null;
  courierServiceName?: string | null;
  preferredShipmentMode?: string | null;
  separateInvoicePrint?: boolean | null;
  reshipTag?: string | null;
  [key: string]: any;
}
