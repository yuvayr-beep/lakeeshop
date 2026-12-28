export type StockReservationStatus =
  | 'ACTIVE'
  | 'PARTIALLY_RELEASED'
  | 'RELEASED'
  | 'CANCELLED'
  | string;

export interface StockReservationItem {
  orderedProductId?: number;
  productId: number;
  reservedQty: number;
  releasedQty: number;
  cancelledQty: number;
  reservedUnitIds?: number[];
}

export interface StockReservation {
  id: number;
  reservationRefNo: string;
  clientId: number;
  businessUnitId?: number | null;
  clientPoRef?: string | null;
  reservationStatus: StockReservationStatus;
  expiryDate?: string | null;
  remarks?: string | null;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: number;
  updatedBy?: number;
  totalReservedUnits: number;
  totalReleasedUnits: number;
  totalCancelledUnits: number;
  items: StockReservationItem[];
}

export interface CreateReservationItemPayload {
  productId: number;
  quantity: number;
}

export interface CreateStockReservationRequest {
  clientId: number;
  businessUnitId?: number | null;
  clientPoRef?: string;
  expiryDate?: string;
  remarks?: string;
  items: CreateReservationItemPayload[];
}

export interface ReleaseReservationItemPayload {
  productId: number;
  quantity: number;
}

export interface ReleaseStockReservationRequest {
  items: ReleaseReservationItemPayload[];
  releasedOrderRef?: string;
  triggerAutoAllocate?: boolean;
  remarks?: string;
}

export interface StockReservationFilterParams {
  clientId?: number | string;
  status?: StockReservationStatus;
}
