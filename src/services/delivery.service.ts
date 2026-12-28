import axiosInstance from '@/lib/axios';
import {
  DeliveryStatusUpdateRequest,
  DeliveryStatusUpdateResponse,
  DeliveryRecord,
  DeliveryUploadResponse,
} from '@/types/delivery';
import { isTransitionFailedMessage } from './outscan.service';

const DELIVERY_STORAGE_KEY = 'lakee_delivery_history_v1';

export const deliveryService = {
  /**
   * Update shipment lifecycle status to DELIVERED (statusId = 11)
   * POST /courier/invoice/status/update (using execution_ref_no)
   */
  async updateDeliveryStatus(
    executionRefNo: string,
    deliveryDateTime: string,
    remarks: string
  ): Promise<DeliveryStatusUpdateResponse> {
    const payload: DeliveryStatusUpdateRequest = {
      type: 'execution_ref_no',
      statusId: 11,
      items: [
        {
          identifier: executionRefNo.trim(),
          statusDate: deliveryDateTime,
          remarks: remarks.trim() || 'Delivered to consignee',
          stockStatus: 'DELIVERED',
        },
      ],
      typeAsString: 'execution_ref_no',
    };

    const response = await axiosInstance.post<DeliveryStatusUpdateResponse>(
      '/courier/invoice/status/update',
      payload
    );
    return response.data;
  },

  /**
   * Download sample template for delivery upload
   * GET /courier/invoice/status/upload/template?format=xlsx
   */
  async downloadUploadTemplate(format: string = 'xlsx'): Promise<void> {
    const response = await axiosInstance.get(
      '/courier/invoice/status/upload/template',
      {
        params: { format },
        responseType: 'blob',
        headers: {
          Accept: '*/*',
        },
      }
    );

    const filename = `delivery_status_upload_template.${format}`;
    const blob = new Blob([response.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const downloadUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(downloadUrl);
  },

  /**
   * Upload Excel/CSV file for delivery update (type=AWB, statusId=11)
   * POST /courier/invoice/status/upload?type=AWB&statusId=11
   */
  async uploadDeliveryFile(
    file: File,
    defaultStatusDate?: string
  ): Promise<DeliveryUploadResponse> {
    const formData = new FormData();
    formData.append('file', file);

    const params: Record<string, any> = {
      type: 'AWB',
      statusId: 11,
    };
    if (defaultStatusDate) {
      params.defaultStatusDate = defaultStatusDate;
    }

    const response = await axiosInstance.post<DeliveryUploadResponse>(
      '/courier/invoice/status/upload',
      formData,
      {
        params,
        headers: {
          'Content-Type': 'multipart/form-data',
          Accept: 'application/json',
        },
      }
    );

    return response.data;
  },

  /**
   * History storage for delivery updates
   */
  loadHistory(): DeliveryRecord[] {
    if (typeof window === 'undefined') return [];
    try {
      const stored = localStorage.getItem(DELIVERY_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          return parsed.map((rec) => {
            if (rec.status === 'SUCCESS' && isTransitionFailedMessage(rec.message)) {
              return { ...rec, status: 'FAILED' };
            }
            return rec;
          });
        }
      }
    } catch (e) {
      console.warn('Failed to parse delivery history:', e);
    }
    return [];
  },

  saveHistory(records: DeliveryRecord[]): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(DELIVERY_STORAGE_KEY, JSON.stringify(records));
    } catch (e) {
      console.warn('Failed to save delivery history:', e);
    }
  },

  clearHistory(): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.removeItem(DELIVERY_STORAGE_KEY);
    } catch (e) {
      console.warn('Failed to clear delivery history:', e);
    }
  },
};
