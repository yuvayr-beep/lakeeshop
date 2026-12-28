export interface InvoiceGroupDetail {
  id?: number;
  clientId: number;
  programId: number;
  courierServiceId: number;
  clientName?: string;
  programName?: string | null;
  courierId?: number;
  courierName?: string;
  courierServiceCode?: string | null;
  shipMode: string;
}

export interface InvoiceGroup {
  id: number;
  groupName: string;
  remarks: string;
  sequenceNo: number;
  status: boolean;
  details: InvoiceGroupDetail[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateInvoiceGroupPayload {
  groupName: string;
  remarks: string;
  sequenceNo: number;
  details: {
    clientId: number;
    programId: number;
    courierServiceId: number;
  clientName?: string;
  programName?: string | null;
  courierId?: number;
  courierName?: string;
  courierServiceCode?: string | null;
    shipMode: string;
  }[];
}

export interface EditInvoiceGroupPayload {
  groupName: string;
  remarks: string;
  sequenceNo: number;
  details: {
    id?: number;
    clientId: number;
    programId: number;
    courierServiceId: number;
  clientName?: string;
  programName?: string | null;
  courierId?: number;
  courierName?: string;
  courierServiceCode?: string | null;
    shipMode: string;
  }[];
}

export interface BusinessUnit {
  id: number;
  clientId: number;
  unitCode?: string;
  unitName?: string;
  merchantId?: string;
  legalName?: string;
  dispatchWithinDays?: number;
  deliverWithinDays?: number;
  hasOwnProductCode?: boolean;
  hasMultiProductOrder?: boolean;
  hasProgram?: boolean;
  status?: number;
}

export interface ClientItem {
  id: number;
  clientCode: string;
  clientName: string;
  legalName?: string;
  logoUrl?: string;
  status?: number;
  remarks?: string;
  businessUnits?: BusinessUnit[];
}

export interface ClientProgram {
  id: number;
  businessUnitId: number;
  programCode: string;
  programName: string;
  programLabel?: string;
  poweredByDescription?: string;
  allowRpi?: boolean;
  isSeparateInvoicePrint?: boolean;
  tatHours?: number;
  status?: number;
}

export interface CourierServiceItem {
  id: number;
  courierId: number;
  serviceCode: string;
  serviceName: string;
  serviceType: string;
  description?: string;
  attributes?: string;
  status?: boolean;
}


export interface InvoiceGroupUploadResponse {
  batchId?: number;
  batchNo?: string;
  clientCode?: string;
  clientName?: string;
  businessUnitName?: string;
  orderFileName?: string;
  uploadedAt?: string;
  totalOrderCount?: number;
  passCount?: number;
  warningCount?: number;
  failCount?: number;
  sourceId?: number;
  originalFileUrl?: string;
  batchType?: number;
  batchStatus?: number;
  message?: string;
}

export interface InvoiceGroupDetailItem {
  id: number;
  clientId: number;
  clientName?: string;
  programId?: number | null;
  programName?: string | null;
  courierId?: number;
  courierName?: string;
  courierServiceId?: number | null;
  courierServiceCode?: string | null;
  shipMode: string;
}

export interface AddInvoiceGroupDetailPayload {
  clientId: number;
  programId?: number | null;
  courierId: number;
  shipMode: 'DP' | 'SURFACE' | string;
}

export interface CourierMasterOption {
  id: number;
  courierCode: string;
  courierName: string;
  status?: boolean | number;
}
