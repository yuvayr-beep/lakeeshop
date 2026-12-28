import axiosInstance from '@/lib/axios';
import { parseNdjsonOrJson } from '@/services/zillionOrders.service';

export interface ActiveHoldOrderItem {
  execution_id: number;
  execution_ref_no: string;
  execution_status?: number;
  execution_created_at?: string;
  client_name?: string;
  client_order_no?: string;
  order_ref_no?: string;
  pack_ref_no?: string | null;
  pack_status?: string;
  parent_order_id?: number;
  child_order_id?: number;
  po_number?: string;
  order_date?: string;
  order_processed_date?: string;
  dispatch_date?: string | null;
  delivery_date?: string | null;
  product_code?: string;
  client_product_code?: string;
  product_name?: string;
  product_brand?: string;
  order_qty?: number;
  pack_qty?: number;
  api_pricing?: number | null;
  courier_name?: string | null;
  courier_awb_no?: string | null;
  ship_mode?: string | null;
  person_to_deliver?: string;
  mobile?: string;
  email?: string;
  shipment_address_line1?: string;
  shipment_address_line2?: string;
  shipment_address_line3?: string | null;
  shipment_address_line4?: string | null;
  city?: string;
  state?: string;
  state_code?: string;
  zip?: string;
  is_hold?: string | boolean | null;
  hold_remarks?: string | null;
  is_preorder?: string;
  is_split?: string;
  is_alternate?: string;
  reship_qty?: number | null;
  reship_courier_name?: string;
  reship_courier_awb_no?: string;
  reship_mode?: string;
  reship_dispatch_date?: string | null;
  [key: string]: any;
}

export interface ActiveHoldQueryParams {
  clientName?: string;
  page?: number;
  size?: number;
}

export interface ClientSelectItem {
  id: number;
  clientCode: string;
  clientName: string;
}

export const holdUnholdReportService = {
  /**
   * 1. Get Active Holds list (Paginated NDJSON)
   * GET /order/dashboard/details?metricType=activeHolds&page=0&size=20
   */
  getActiveHolds: async (params?: ActiveHoldQueryParams): Promise<ActiveHoldOrderItem[]> => {
    const queryParams: Record<string, any> = {
      metricType: 'activeHolds',
      page: params?.page ?? 0,
      size: params?.size ?? 20,
    };

    if (params?.clientName && params.clientName !== 'ALL') {
      queryParams.clientName = params.clientName;
    }

    const response = await axiosInstance.get('/order/dashboard/details', {
      params: queryParams,
      headers: {
        Accept: 'application/x-ndjson, application/json, */*',
      },
      transformResponse: [(data) => data],
    });

    return parseNdjsonOrJson<ActiveHoldOrderItem>(response.data);
  },

  /**
   * 2. Download Active Holds Excel Report
   * POST /order/dashboard/details/excel?metricType=activeHolds
   */
  downloadActiveHoldsExcel: async (clientName?: string): Promise<void> => {
    const queryParams: Record<string, any> = {
      metricType: 'activeHolds',
    };

    if (clientName && clientName !== 'ALL') {
      queryParams.clientName = clientName;
    }

    const response = await axiosInstance.post(
      '/order/dashboard/details/excel',
      '',
      {
        params: queryParams,
        responseType: 'blob',
        headers: {
          Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, */*',
        },
      }
    );

    const blob = new Blob([response.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const clientSuffix = clientName && clientName !== 'ALL' ? `_${clientName}` : '';
    link.setAttribute(
      'download',
      `Hold_Unhold_Report${clientSuffix}_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  /**
   * 3. Fetch Clients list for dropdown
   */
  getClientsList: async (): Promise<ClientSelectItem[]> => {
    try {
      const response = await axiosInstance.get('/client', {
        headers: {
          Accept: 'application/x-ndjson, application/json, */*',
        },
        transformResponse: [(data) => data],
      });

      const parsed = parseNdjsonOrJson<any>(response.data);
      const clients: ClientSelectItem[] = [];
      parsed.forEach((c: any) => {
        if (c && c.clientName) {
          clients.push({
            id: c.id,
            clientCode: c.clientCode || '',
            clientName: c.clientName,
          });
        }
      });

      return clients.sort((a, b) => a.clientName.localeCompare(b.clientName));
    } catch (err) {
      console.warn('Failed to fetch clients list:', err);
      return [];
    }
  },
};
