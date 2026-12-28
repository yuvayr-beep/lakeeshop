export interface WarehouseDispatchConfigItem {
  id: number;
  clientId: number;
  clientName?: string;
  shipMode: string;
  excludedKeywords: string;
  isActive: boolean;
  description?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface WarehouseDispatchConfigRequestDto {
  id?: number | null;
  clientId: number;
  shipMode: string;
  excludedKeywords: string;
  isActive: boolean;
  description?: string;
}

export interface WarehouseDispatchConfigFilterParams {
  searchQuery?: string;
  shipMode?: string;
  status?: string;
}
