import axiosInstance from '@/lib/axios';

export interface PhoneUploadFailureItem {
  clientOrderNo: string;
  phoneNo: string;
  reason: string;
}

export interface PhoneUploadResultData {
  totalRecords: number;
  successCount: number;
  failureCount: number;
  failures: PhoneUploadFailureItem[];
}

export interface PhoneUploadResponse {
  success: boolean;
  message: string;
  data: PhoneUploadResultData;
  timestamp?: string;
}

export const easyrewardzPhoneUploadService = {
  /**
   * Download official Excel template (.xlsx)
   * GET /order/parent-orders/upload-easyrewardz-phone/template
   */
  downloadTemplate: async (): Promise<void> => {
    const url = '/order/parent-orders/upload-easyrewardz-phone/template';

    const response = await axiosInstance.get(url, {
      responseType: 'blob',
      headers: {
        Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, */*',
      },
    });

    const blob = new Blob([response.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const downloadUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.setAttribute('download', 'easyrewardz_phone_upload_template.xlsx');
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(downloadUrl);
  },

  /**
   * Upload & Process populated Excel/CSV template
   * POST /order/parent-orders/upload-easyrewardz-phone
   */
  uploadPhoneNumbers: async (
    file: File,
    clientId: number = 24,
    _userId: number = 1
  ): Promise<PhoneUploadResponse> => {
    const formData = new FormData();
    formData.append('file', file);

    const headers: Record<string, string> = {
      'Content-Type': 'multipart/form-data',
    };

    const response = await axiosInstance.post<PhoneUploadResponse>(
      '/order/parent-orders/upload-easyrewardz-phone',
      formData,
      {
        params: { clientId },
        headers,
      }
    );

    return response.data;
  },
};
