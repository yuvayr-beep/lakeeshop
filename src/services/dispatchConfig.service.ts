import axiosInstance from '@/lib/axios';
import {
  WarehouseDispatchConfigItem,
  WarehouseDispatchConfigRequestDto,
} from '@/types/dispatchConfig';

export const dispatchConfigService = {
  // 1. List All Configurations
  // GET /courier/warehouse-dispatch-config
  getDispatchConfigs: async (): Promise<WarehouseDispatchConfigItem[]> => {
    const url = '/courier/warehouse-dispatch-config';
    const response = await axiosInstance.get(url, {
      headers: {
        Accept: 'application/json',
      },
    });

    if (Array.isArray(response?.data)) {
      return response.data;
    }
    if (Array.isArray(response?.data?.data)) {
      return response.data.data;
    }
    return [];
  },

  // 2. Create or Update Configuration
  // POST /courier/warehouse-dispatch-config
  createOrUpdateDispatchConfig: async (
    payload: WarehouseDispatchConfigRequestDto
  ): Promise<WarehouseDispatchConfigItem> => {
    const url = '/courier/warehouse-dispatch-config';

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };

    const response = await axiosInstance.post(url, payload, {
      headers,
    });

    if (response?.data?.data) {
      return response.data.data;
    }
    return response.data;
  },

  // 3. Deactivate Configuration
  // DELETE /courier/warehouse-dispatch-config/{id}?active=false
  deactivateDispatchConfig: async (id: number): Promise<void> => {
    const url = `/courier/warehouse-dispatch-config/${id}?active=false`;
    await axiosInstance.delete(url, {
      headers: {
        Accept: 'application/json',
      },
    });
  },
};
