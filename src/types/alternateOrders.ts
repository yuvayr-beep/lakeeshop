export interface AlternateOrderItem {
  id: number;
  executionRefNo: string;
  childOrderId: number;
  executionType: number;
  executionQty: number;
  executionStatus: number;
  packRefNo?: string | null;
  awbNumber?: string | null;
  courierId?: number | null;
  shipMode?: string | null;
  totalProductCost?: number;
  isPreorder?: boolean;
  preorderDate?: string | null;
  invoiceTaken?: boolean | null;
  preorderType?: string | null;
  shortageReasonId?: number | null;
  shortageReasonCode?: string | null;
  shortageReasonName?: string | null;
  isHold?: boolean | null;
  holdReason?: string | null;
  isExternalFulfillment?: boolean;
  externalFulfillmentType?: string | null;
  courierName?: string | null;
  stockAssignDate?: string | null;
  courierAssignDate?: string | null;
  awbAssignDate?: string | null;
  invoicePrintDate?: string | null;
  invoiceListDate?: string | null;
  outscanDate?: string | null;
  deliveryDate?: string | null;
  returnDate?: string | null;
  reversePickupDate?: string | null;
  reverseDeliveryDate?: string | null;
  holdAt?: string | null;
  closedAt?: string | null;
  createdAt: string;
  parentOrderId?: number;

  // Original Product Details
  productId?: number;
  productCode?: string;
  productName?: string;
  brandId?: number;
  brandName?: string;
  orderedQty?: number;
  clientUnitPrice?: number;
  totalAmount?: number;
  orderLineStatus?: number;
  isAdhoc?: boolean;

  // Client & Order Details
  clientId?: number;
  businessUnitId?: number;
  clientOrderNo?: string;
  orderRefNo?: string;
  orderDate?: string;
  orderDateTime?: string;
  customerFirstName?: string;
  customerLastName?: string | null;
  mobile?: string;
  pincode?: string;
  city?: string;
  state?: string;
  executionTypeName?: string;
  executionStatusName?: string;
  clientName?: string;
  businessUnitName?: string;

  // Alternate Product Details
  isAlternate?: boolean;
  alternateProductId?: number | null;
  alternateProductCode?: string | null;
  alternateProductName?: string | null;
  alternateBrandName?: string | null;

  [key: string]: any;
}

export interface AlternateOrdersFilterParams {
  orderDateFrom: string; // YYYY-MM-DD
  orderDateTo: string;   // YYYY-MM-DD
  isAlternate?: boolean; // defaults to true
}
