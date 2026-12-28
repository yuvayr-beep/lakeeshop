import axiosInstance from '@/lib/axios';
import {
  StockReservation,
  StockReservationFilterParams,
  CreateStockReservationRequest,
  ReleaseStockReservationRequest,
} from '@/types/stockReservation';

function unwrapResponseData<T>(raw: any): T {
  if (
    raw &&
    typeof raw === 'object' &&
    !Array.isArray(raw) &&
    'data' in raw &&
    raw.data !== undefined
  ) {
    return raw.data as T;
  }
  return raw as T;
}

function parseReservationList(raw: any): StockReservation[] {
  const payload = unwrapResponseData<any>(raw);
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === 'object') {
    if (Array.isArray(payload.content)) return payload.content;
    if (Array.isArray(payload.items)) return payload.items;
  }
  return [];
}

export const stockReservationService = {
  /**
   * GET /stock/reservations
   * Optionally filter by clientId and/or status (ACTIVE, PARTIALLY_RELEASED, RELEASED, CANCELLED)
   */
  getReservations: async (params?: StockReservationFilterParams): Promise<StockReservation[]> => {
    const queryParams: Record<string, string | number> = {};
    if (params?.clientId !== undefined && params.clientId !== '' && params.clientId !== 'ALL') {
      queryParams.clientId = Number(params.clientId);
    }
    if (params?.status && params.status !== 'ALL') {
      queryParams.status = params.status;
    }

    const response = await axiosInstance.get('/stock/reservations', {
      params: Object.keys(queryParams).length > 0 ? queryParams : undefined,
      headers: {
        Accept: 'application/json, */*',
      },
    });
    return parseReservationList(response.data);
  },

  /**
   * GET /stock/reservations/{id}
   */
  getReservationById: async (id: number | string): Promise<StockReservation> => {
    const response = await axiosInstance.get(`/stock/reservations/${id}`, {
      headers: {
        Accept: 'application/json, */*',
      },
    });
    return unwrapResponseData<StockReservation>(response.data);
  },

  /**
   * POST /stock/reservations
   * Blocks available inventory units (status = CLIENT_BLOCKED) for a client advance email/PO
   */
  createReservation: async (payload: CreateStockReservationRequest): Promise<StockReservation> => {
    const response = await axiosInstance.post('/stock/reservations', payload, {
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, */*',
      },
    });
    return unwrapResponseData<StockReservation>(response.data);
  },

  /**
   * POST /stock/reservations/{id}/release
   * Releases all or partial reserved units back to AVAILABLE and optionally triggers preorder auto-allocation
   */
  releaseReservation: async (
    id: number | string,
    payload: ReleaseStockReservationRequest
  ): Promise<StockReservation> => {
    const response = await axiosInstance.post(`/stock/reservations/${id}/release`, payload, {
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, */*',
      },
    });
    return unwrapResponseData<StockReservation>(response.data);
  },

  /**
   * POST /stock/reservations/{id}/cancel?remarks=...
   * Cancels remaining reserved quantity in a reservation
   */
  cancelReservation: async (id: number | string, remarks?: string): Promise<StockReservation> => {
    const trimmed = remarks?.trim();
    const response = await axiosInstance.post(`/stock/reservations/${id}/cancel`, '', {
      params: trimmed ? { remarks: trimmed } : undefined,
      headers: {
        Accept: 'application/json, */*',
      },
    });
    return unwrapResponseData<StockReservation>(response.data);
  },
};
