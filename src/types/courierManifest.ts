export interface CourierManifestItem {
  invoiceId: number;
  invoiceNumber: string;
  courierName: string;
  clientName: string;
  clientOrderNo: string;
  orderDate: string;
  orderRefNo: string;
  packRefNo: string;
  shipMode: string;
  awbNumber: string;
  productName: string;
  quantity: number;
  dispatchedDate: string;
  clientUnitPrice: number;
  totalAmount: number;
  emailStatus: string | null;
}

export interface CourierManifestFilterParams {
  onlyPendingEmail?: boolean;
  clientId?: number | string;
  courierId?: number | string;
  shipMode?: string; // 'DP' | 'SURFACE'
  fromDate?: string; // YYYY-MM-DD (invoice.outscan_date)
  toDate?: string; // YYYY-MM-DD (invoice.outscan_date)
}

export interface CourierManifestSendEmailParams {
  courierId: number | string;
  shipMode?: string; // 'DP' | 'SURFACE'
  fromDate?: string;
  toDate?: string;
}

export interface CourierManifestLogParams {
  courierId?: number | string;
  fromDate?: string;
  toDate?: string;
}

export interface CourierManifestLog {
  id: number;
  courierId?: number | null;
  courierName?: string | null;
  shipMode?: string | null;
  manifestDate?: string | null;
  awbCount: number;
  recipientEmail?: string | null;
  ccEmails?: string | null;
  excelFilePath?: string | null;
  emailStatus: 'PENDING' | 'SENT' | 'FAILED' | 'SKIPPED' | string;
  errorMessage?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface CourierManifestApiResponse {
  success: boolean;
  message: string;
  data: CourierManifestItem[];
  timestamp?: string;
}

export interface CourierManifestSendEmailResponse {
  success: boolean;
  message: string;
  data?: any;
  timestamp?: string;
}
