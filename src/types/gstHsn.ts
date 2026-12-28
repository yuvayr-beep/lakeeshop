export interface GstHsnItem {
  id: number;
  hsnCode: string;
  description: string;
  status: boolean;
  createdAt?: string | null;
  updatedAt?: string | null;
  createdBy?: number | string | null;
  updatedBy?: number | string | null;
}

export interface GstHsnPageData {
  size: number;
  content: GstHsnItem[];
  page: number;
  totalElements: number;
}

export interface GstHsnPayload {
  hsnCode: string;
  description: string;
}
