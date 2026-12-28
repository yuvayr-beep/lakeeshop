export interface WarehousePickingBatchItem {
  id?: number | string;
  batchId: number | string;
  batchNo?: string;
  batchNumber?: string;
  recordCount?: number;
  orderCount?: number;
  totalOrders?: number;
  batchStatus?: string;
  status?: string;
  createdAt?: string;
  createdDate?: string;
  generationTimestamp?: string;
  invoiceListDate?: string;
  createdBy?: number | string;
  createdByName?: string;
}

export interface BatchOrderDetailItem {
  id?: number | string;
  executionId?: number | string;
  orderId?: number | string;
  orderRefNo?: string;
  clientOrderNo?: string;
  packRefNo?: string;
  awbNumber?: string;
  courierId?: number;
  courierCode?: string;
  courierName?: string;
  shipMode?: string;
  consigneeName?: string;
  consigneeAddressLine1?: string;
  consigneeAddressLine2?: string;
  consigneeAddressLine3?: string;
  consigneeAddressLine4?: string;
  consigneeAddress?: string;
  consigneeCity?: string;
  consigneeState?: string;
  consigneePincode?: string;
  consigneeMobile?: string;
  consigneePhone?: string;
  consigneeEmail?: string;
  productCode?: string;
  sku?: string;
  productName?: string;
  alternateProductName?: string;
  quantity?: number;
  weight?: number;
  totalWeight?: number;
  rate?: number;
  totalRate?: number;
  executionStatus?: number | string;
  status?: string;
  invoiceNumber?: string;
  clientName?: string;
  createdAt?: string;
}

export interface WarehousePickingBatchFilterParams {
  startDate?: string;
  endDate?: string;
  search?: string;
}
