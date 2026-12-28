export type InvoiceListRequestType = 'ALL' | 'orderRefNo' | 'packRefNo' | 'awbNumber';

export interface InvoiceListFilterRequestDto {
  requestType: InvoiceListRequestType | string;
  requestValue?: string[];
  clientId?: number[];
}

export interface InvoiceListPreviewDto {
  executionId: number;
  invoiceId?: number;
  invoiceNumber?: string;
  clientId: number;
  clientName: string;
  programName?: string | null;
  clientOrderNo: string;
  orderDate?: string;
  orderRefNo?: string;
  packRefNo?: string;
  productId?: number;
  productCode?: string;
  productName?: string;
  alternateProductName?: string;
  quantity?: number;
  preorderDate?: string | null;
  awbDate?: string | null;
  weight?: number | null;
  totalWeight?: number | null;
  length?: number | null;
  breadth?: number | null;
  height?: number | null;
  rate?: number | null;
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
  otherDetails?: string | null;
  invoiceStatus?: string;
  isInvoiceListPrinted?: boolean;
  invoiceListBatchId?: number | null;
  invoiceListBatchNo?: string | null;
  nonPrintableReason?: string | null;
}

export interface InvoiceListPreviewResponseData {
  printableInvoices: InvoiceListPreviewDto[];
  warehouseDispatchInvoices: InvoiceListPreviewDto[];
  nonPrintableInvoices: InvoiceListPreviewDto[];
}

export interface InvoiceListBatchItem {
  batchId: number;
  batchNo: string;
  recordCount: number;
  batchStatus: string;
  createdAt: string;
  createdBy?: number;
  createdByName?: string;
}

export interface InvoiceListBatchFilterParams {
  startDate?: string;
  endDate?: string;
}
