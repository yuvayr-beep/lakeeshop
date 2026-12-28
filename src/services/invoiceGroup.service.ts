import axiosInstance from '@/lib/axios';
import {
  InvoiceGroup,
  InvoiceGroupDetailItem,
  AddInvoiceGroupDetailPayload,
  CreateInvoiceGroupPayload,
  EditInvoiceGroupPayload,
  ClientItem,
  ClientProgram,
  CourierServiceItem,
  CourierMasterOption,
  InvoiceGroupUploadResponse,
} from '@/types/invoiceGroup';

// Helper function to safely parse NDJSON or standard JSON response
export const parseNdjson = (raw: any): any[] => {
  if (!raw) return [];

  // 1. If string (NDJSON lines or standard JSON string)
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];

    // Attempt parsing as single JSON object or array first
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed;
      if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.data)) return parsed.data;
        if (parsed.data && typeof parsed.data === 'object') return [parsed.data];
        // Single object without 'data' wrapper
        return [parsed];
      }
    } catch {
      // Not a single valid JSON - process as multi-line NDJSON stream
    }

    // Split by newlines for NDJSON stream
    const items: any[] = [];
    trimmed.split(/\r?\n/).forEach((line) => {
      const lineTrim = line.trim();
      if (lineTrim) {
        try {
          const parsedLine = JSON.parse(lineTrim);
          if (Array.isArray(parsedLine)) {
            items.push(...parsedLine);
          } else if (parsedLine && typeof parsedLine === 'object') {
            if (Array.isArray(parsedLine.data)) {
              items.push(...parsedLine.data);
            } else if (parsedLine.data && typeof parsedLine.data === 'object') {
              items.push(parsedLine.data);
            } else {
              items.push(parsedLine);
            }
          }
        } catch (e) {
          console.error('Error parsing NDJSON line:', lineTrim, e);
        }
      }
    });
    return items;
  }

  // 2. If already an array
  if (Array.isArray(raw)) return raw;

  // 3. If an object (e.g. single record parsed by Axios)
  if (raw && typeof raw === 'object') {
    if (Array.isArray(raw.data)) return raw.data;
    if (raw.data && typeof raw.data === 'object') return [raw.data];
    // Single record without 'data' wrapper (e.g. { id: 26, groupName: "AXIS", details: [...] })
    return [raw];
  }

  return [];
};

export const invoiceGroupService = {
  // GET List of Invoice Groups
  // GET /courier/invoice-group
  getInvoiceGroups: async (): Promise<InvoiceGroup[]> => {
    const response = await axiosInstance.get('/courier/invoice-group', {
      headers: {
        Accept: 'application/x-ndjson, application/json, */*',
      },
      responseType: 'text',
    });
    return parseNdjson(response.data);
  },

  // GET Single Invoice Group
  // GET /courier/invoice-group/{id}
  getInvoiceGroupById: async (id: number): Promise<InvoiceGroup> => {
    const response = await axiosInstance.get(`/courier/invoice-group/${id}`, {
      headers: {
        Accept: 'application/json',
      },
    });

    if (response.data && response.data.data) {
      return response.data.data;
    }
    return response.data;
  },

  // POST Create Invoice Group
  // POST /courier/invoice-group
  createInvoiceGroup: async (payload: CreateInvoiceGroupPayload): Promise<InvoiceGroup> => {
    const response = await axiosInstance.post('/courier/invoice-group', payload, {
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
    });

    if (response.data && response.data.data) {
      return response.data.data;
    }
    return response.data;
  },

  // PUT Edit Invoice Group
  // PUT /courier/invoice-group/{id}
  updateInvoiceGroup: async (id: number, payload: EditInvoiceGroupPayload): Promise<InvoiceGroup> => {
    const response = await axiosInstance.put(`/courier/invoice-group/${id}`, payload, {
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
    });

    if (response.data && response.data.data) {
      return response.data.data;
    }
    return response.data;
  },

  // DELETE Invoice Group
  // DELETE /courier/invoice-group/{id}
  deleteInvoiceGroup: async (id: number): Promise<void> => {
    await axiosInstance.delete(`/courier/invoice-group/${id}`, {
      headers: {
        Accept: 'application/json',
      },
    });
  },

  // GET Clients list for dropdown selection
  // GET /client
  getClients: async (): Promise<ClientItem[]> => {
    const response = await axiosInstance.get('/client', {
      headers: {
        Accept: 'application/x-ndjson, application/json, */*',
      },
      responseType: 'text',
    });
    return parseNdjson(response.data);
  },

  // GET Client Programs for a specific business unit ID
  // GET /client/program/{businessUnitId}
  getClientPrograms: async (businessUnitId: number): Promise<ClientProgram[]> => {
    const response = await axiosInstance.get(`/client/program/${businessUnitId}`, {
      headers: {
        Accept: 'application/x-ndjson, application/json, */*',
      },
      responseType: 'text',
    });
    return parseNdjson(response.data);
  },

  // GET Courier Services list
  // GET /courier/services
  getCourierServices: async (): Promise<CourierServiceItem[]> => {
    const response = await axiosInstance.get('/courier/services', {
      headers: {
        Accept: 'application/x-ndjson, application/json, */*',
      },
      responseType: 'text',
    });
    return parseNdjson(response.data);
  },

  // POST Add Single Detail Rule to Invoice Group
  // POST /courier/invoice-group/{groupId}/details
  addInvoiceGroupDetail: async (
    groupId: number,
    payload: AddInvoiceGroupDetailPayload
  ): Promise<InvoiceGroupDetailItem> => {
    const response = await axiosInstance.post(`/courier/invoice-group/${groupId}/details`, payload, {
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
    });

    if (response.data && response.data.success === false) {
      throw new Error(response.data.message || 'Failed to add detail rule.');
    }
    if (response.data && response.data.data) {
      return response.data.data;
    }
    return response.data;
  },

  // DELETE Single Detail Rule from Invoice Group
  // DELETE /courier/invoice-group/{groupId}/details/{detailId}
  deleteInvoiceGroupDetail: async (groupId: number, detailId: number): Promise<void> => {
    const response = await axiosInstance.delete(
      `/courier/invoice-group/${groupId}/details/${detailId}`,
      {
        headers: {
          Accept: 'application/json',
        },
      }
    );
    if (response.data && response.data.success === false) {
      throw new Error(response.data.message || 'Failed to delete detail rule.');
    }
  },

  // GET Active Couriers list for New Invoice Group dropdown
  // GET /courier
  getCouriers: async (): Promise<CourierMasterOption[]> => {
    const response = await axiosInstance.get('/courier', {
      headers: {
        Accept: 'application/x-ndjson, application/json, */*',
      },
      responseType: 'text',
    });
    return parseNdjson(response.data);
  },

  // GET Download Template
  // GET /courier/invoice-group/template
  downloadTemplate: async (): Promise<Blob> => {
    const response = await axiosInstance.get('/courier/invoice-group/template', {
      responseType: 'blob',
      headers: {
        Accept: '*/*',
      },
    });
    return response.data;
  },

  // POST Upload Excel File
  // POST /courier/invoice-group/upload
  uploadInvoiceGroupExcel: async (file: File): Promise<InvoiceGroupUploadResponse> => {
    const formData = new FormData();
    formData.append('file', file);

    const response = await axiosInstance.post('/courier/invoice-group/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
        Accept: 'application/json',
      },
    });

    return response.data?.data || response.data;
  },
};
