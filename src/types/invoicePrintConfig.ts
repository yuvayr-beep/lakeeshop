export interface InvoicePrintConfigItem {
  id: number;
  clientId: number | null;
  clientName: string | null;
  isGlobal: boolean;
  separateBulk: boolean;
  bulkThresholdQuantity: number;
  description: string | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface InvoicePrintConfigPayload {
  id?: number;
  clientId: number | null;
  separateBulk: boolean;
  bulkThresholdQuantity: number;
  description?: string | null;
  isActive: boolean;
}
