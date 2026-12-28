export interface SupplierInvoiceGrnItem {
  id: number;
  grnItemId?: number | null;
  grnId: number;
  grnNumber: string;
  grnDate: string;
  warehouseId: number;
  warehouseName: string;
  previousPrice?: number | null;
  invoiceNumber: string;
  invoiceDate: string;
  gstType?: string | number | null;
  productId: number;
  productCode: string;
  supplierId?: number | null;
  supplierName?: string | null;
  supplierGstin?: string | null;
  productName: string;
  brand: string;
  costPriceInclTax?: number | null;
  hsnCode: string;
  invoiceQty: number;
  receivedQty: number;
  unitPrice: number;
  correctedUnitPrice?: number | null;
  mrp?: number | null;
  discountAmount?: number | null;
  discountType?: 'FIXED' | 'PERCENTAGE' | string | null;
  purchaseOrderItemId?: number | null;
  taxableValueWithQty?: number | null;
  taxPercentage: number;
  taxAmount?: number | null;
  totalValue: number;
  grandTotal?: number | null;
  invoiceDiscountAmount?: number | null;
  invoiceDiscountType?: 'FIXED' | 'PERCENTAGE' | string | null;
  remarks?: string | null;
  shortSupply: number;
  createdBy?: string | null;
  updatedBy?: string | null;
  invoiceStatus?: number | null;
  verified?: boolean | null;
  isVerified?: boolean | null;
  grnVerified?: boolean | null;
  verifiedBy?: string | number | null;
  verifiedAt?: string | null;
  verifiedDate?: string | null;
}

export interface GroupedInvoice {
  groupKey: string;
  invoiceNumber: string;
  invoiceDate: string;
  grnId: number;
  grnNumber: string;
  grnDate: string;
  warehouseName: string;
  warehouseId: number;
  supplierId?: number | null;
  supplierName: string;
  supplierGstin?: string | null;
  gstType: string | number | null;
  grandTotal: number;
  invoiceDiscountAmount?: number | null;
  invoiceDiscountType?: 'FIXED' | 'PERCENTAGE' | string | null;
  remarks?: string | null;
  createdBy: string;
  updatedBy: string;
  invoiceStatus: 0 | 1 | 2;
  verified: boolean;
  verifiedBy?: string | number | null;
  verifiedAt?: string | null;
  verifiedDate?: string | null;
  items: SupplierInvoiceGrnItem[];
  totalQty: number;
  totalReceivedQty: number;
  totalValue: number;
  itemCount: number;
}

export interface GrnDetailItemDto {
  id: number;
  purchaseOrderItemId?: number | null;
  productId: number;
  productCode?: string | null;
  productName?: string | null;
  invoiceQty: number;
  receivedQty: number;
  unitPrice: number;
  mrp?: number | null;
  taxRate?: number | null;
  taxPercentage?: number | null;
  discountAmount?: number | null;
  discountType?: string | null;
  totalValue?: number | null;
}

export interface GrnDetailDto {
  id: number;
  grnNumber: string;
  grnDate?: string | null;
  warehouseId?: number | null;
  warehouseName?: string | null;
  supplierId?: number | null;
  supplierName?: string | null;
  supplierGstin?: string | null;
  supplierInvoiceNumber?: string | null;
  supplierInvoiceDate?: string | null;
  invoiceTotalAmount?: number | null;
  invoiceDiscountAmount?: number | null;
  invoiceDiscountType?: string | null;
  remarks?: string | null;
  invoiceStatus: number;
  isVerified?: boolean;
  items?: GrnDetailItemDto[];
}

export interface WarehouseOption {
  id: number;
  name: string;
  type?: string;
  address?: string;
  city?: string;
  status?: boolean;
}

export interface SupplierOption {
  id?: number;
  supplierId?: number;
  name?: string;
  legalName?: string;
  supplierName?: string;
  supplierCode?: string;
  gstin?: string | null;
  status?: number;
}

export interface GrnEditRequestDto {
  supplierId?: number;
  supplierName?: string;
  supplierGstin?: string;
  warehouseId?: number;
  supplierInvoiceNumber?: string;
  supplierInvoiceDate?: string;
  invoiceTotalAmount?: number | null;
  invoiceDiscountAmount?: number | null;
  invoiceDiscountType?: 'FIXED' | 'PERCENTAGE' | string;
  remarks?: string;
}

export interface GrnMergeRequestDto {
  targetGrnId: number;
  sourceGrnId: number;
  supplierInvoiceNumber?: string;
  supplierInvoiceDate?: string;
  invoiceTotalAmount?: number | null;
  remarks?: string;
}

export interface GrnItemRequestDto {
  purchaseOrderItemId?: number | null;
  productId: number;
  invoiceQty: number;
  receivedQty: number;
  unitPrice: number;
  mrp?: number | null;
  taxRate: number;
  discountAmount?: number;
  discountType?: 'FIXED' | 'PERCENTAGE';
}

export interface GrnItemUpdateRequestDto {
  invoiceQty: number;
  receivedQty: number;
  unitPrice: number;
  mrp?: number | null;
  taxRate: number;
  discountAmount?: number;
  discountType?: 'FIXED' | 'PERCENTAGE';
}

export interface PendingMergeContext {
  sourceGrn: GroupedInvoice;
  targetGrn: GrnDetailDto;
  suggestedInvoiceNumber?: string;
  suggestedInvoiceDate?: string;
  suggestedTotalAmount?: number | null;
  suggestedRemarks?: string;
  isFromConflict: boolean;
}

export const round2 = (n: number): number => parseFloat((Number.isFinite(n) ? n : 0).toFixed(2));

export const resolveGrnStatus = (
  item: Pick<SupplierInvoiceGrnItem, 'invoiceStatus' | 'isVerified' | 'verified' | 'grnVerified'>,
  optimisticVerified?: boolean
): 0 | 1 | 2 => {
  if (item.invoiceStatus === 2) return 2;
  if (
    optimisticVerified ||
    item.invoiceStatus === 1 ||
    item.isVerified === true ||
    item.verified === true ||
    item.grnVerified === true
  ) {
    return 1;
  }
  return 0;
};

export const getXUserValue = (
  profile?: {
    firstName?: string;
    lastName?: string;
    phoneNumber?: string;
    clientCode?: string;
  } | null
): string => {
  if (profile) {
    const fullName = `${profile.firstName || ''} ${profile.lastName || ''}`.trim();
    if (fullName) return fullName;
    if (profile.phoneNumber) return profile.phoneNumber;
    if (profile.clientCode) return profile.clientCode;
  }
  if (typeof window !== 'undefined') {
    const phone = localStorage.getItem('userPhone');
    if (phone) return phone;
  }
  return 'ADMIN';
};

export const formatCurrencyInr = (amount: number | undefined | null): string => {
  if (amount === undefined || amount === null || Number.isNaN(Number(amount))) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount));
};

export const formatDateShort = (dateStr: string | undefined | null): string => {
  if (!dateStr) return 'N/A';
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
};

export const computeDiscountedUnitPrice = (params: {
  unitPrice: number;
  invoiceQty: number;
  discountAmount?: number | null;
  discountType?: 'FIXED' | 'PERCENTAGE' | string | null;
}): number => {
  const unit = Math.max(0, Number(params.unitPrice) || 0);
  const qty = Math.max(0, Number(params.invoiceQty) || 0);
  const discAmt = Math.max(0, Number(params.discountAmount) || 0);
  if (discAmt <= 0) return round2(unit);
  if (params.discountType === 'FIXED') {
    if (qty > 0) {
      return round2(Math.max(0, unit * qty - discAmt) / qty);
    }
    return round2(Math.max(0, unit - discAmt));
  }
  return round2(Math.max(0, unit * (1 - Math.min(100, discAmt) / 100)));
};

export const computeDiscountedCostPriceInclTax = (params: {
  costPriceInclTax?: number | null;
  invoiceQty: number;
  taxPercentage?: number | null;
  discountAmount?: number | null;
  discountType?: 'FIXED' | 'PERCENTAGE' | string | null;
}): number | null => {
  if (params.costPriceInclTax === null || params.costPriceInclTax === undefined) return null;
  const baseCost = Number(params.costPriceInclTax);
  if (!Number.isFinite(baseCost)) return null;
  const discAmt = Math.max(0, Number(params.discountAmount) || 0);
  if (discAmt <= 0) return round2(baseCost);
  if (params.discountType === 'FIXED') {
    const qty = Math.max(0, Number(params.invoiceQty) || 0);
    const taxPct = Math.max(0, Number(params.taxPercentage) || 0);
    const perPcTaxableDisc = qty > 0 ? discAmt / qty : discAmt;
    const perPcInclTaxDisc = perPcTaxableDisc * (1 + taxPct / 100);
    return round2(Math.max(0, baseCost - perPcInclTaxDisc));
  }
  return round2(Math.max(0, baseCost * (1 - Math.min(100, discAmt) / 100)));
};

export const computeLineTotals = (params: {
  invoiceQty: number;
  unitPrice: number;
  taxRate: number;
  discountAmount: number;
  discountType: 'FIXED' | 'PERCENTAGE' | string;
}) => {
  const qty = Math.max(0, Number(params.invoiceQty) || 0);
  const unit = Math.max(0, Number(params.unitPrice) || 0);
  const taxPct = Math.max(0, Number(params.taxRate) || 0);
  const discAmt = Math.max(0, Number(params.discountAmount) || 0);

  const grossBeforeDiscount = round2(qty * unit);
  const discountValue =
    params.discountType === 'FIXED'
      ? round2(discAmt)
      : round2(grossBeforeDiscount * (Math.min(100, discAmt) / 100));

  const taxableValue = round2(Math.max(0, grossBeforeDiscount - discountValue));
  const taxAmount = round2(taxableValue * (taxPct / 100));
  const totalValue = round2(taxableValue + taxAmount);
  const discountedUnitPrice = computeDiscountedUnitPrice({
    unitPrice: unit,
    invoiceQty: qty,
    discountAmount: discAmt,
    discountType: params.discountType,
  });

  return {
    grossBeforeDiscount,
    discountValue,
    taxableValue,
    discountedUnitPrice,
    taxAmount,
    totalValue,
  };
};

export const computeInvoiceTotals = (params: {
  itemsTotalValue: number;
  invoiceDiscountAmount?: number | null;
  invoiceDiscountType?: 'FIXED' | 'PERCENTAGE' | string | null;
}) => {
  const subtotal = round2(Math.max(0, Number(params.itemsTotalValue) || 0));
  const discAmt = Math.max(0, Number(params.invoiceDiscountAmount) || 0);
  const discType = params.invoiceDiscountType === 'FIXED' ? 'FIXED' : 'PERCENTAGE';
  const discountValue =
    discAmt <= 0
      ? 0
      : round2(
          discType === 'FIXED'
            ? discAmt
            : subtotal * (Math.min(100, discAmt) / 100)
        );
  const rawFinalTotal = round2(Math.max(0, subtotal - discountValue));
  const roundedTotal = Math.round(rawFinalTotal);
  const roundOff = round2(roundedTotal - rawFinalTotal);

  return {
    subtotal,
    discountAmount: discAmt,
    discountType: discType,
    discountValue,
    rawFinalTotal,
    roundedTotal,
    roundOff,
  };
};
