import axiosInstance from '@/lib/axios';
import {
  InvoicePrintConfigItem,
  InvoicePrintConfigPayload,
} from '@/types/invoicePrintConfig';
import { ClientItem } from '@/types/invoiceGroup';
import { invoiceGroupService } from '@/services/invoiceGroup.service';

export const invoicePrintConfigService = {
  // 1. Fetch All Invoice Print Configurations (Global & Client-Specific)
  // GET /courier/invoice-print-config
  getConfigs: async (): Promise<InvoicePrintConfigItem[]> => {
    const url = '/courier/invoice-print-config';
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const authHeader = token ? ` \\\n  -H "Authorization: Bearer ${token}"` : ' \\\n  -H "Authorization: Bearer YOUR_TOKEN_HERE"';

    const swaggerCurl = `curl -X 'GET' \\\n  'https://v2.lakeetech.com${url}' \\\n  -H 'accept: application/json'${authHeader}`;
    const localCurl = `curl -X 'GET' \\\n  '${origin}/api/proxy${url}' \\\n  -H 'accept: application/json'${authHeader}`;

    console.log('%c===================================================', 'color: #2563eb; font-weight: bold;');
    console.log('%c🚀 [Invoice Print Config] REQUEST cURL (Swagger):', 'color: #2563eb; font-weight: bold; font-size: 13px;');
    console.log(swaggerCurl);
    console.log('%c🚀 [Invoice Print Config] REQUEST cURL (Local Proxy):', 'color: #0284c7; font-weight: bold; font-size: 12px;');
    console.log(localCurl);
    console.log('%c===================================================', 'color: #2563eb; font-weight: bold;');

    const response = await axiosInstance.get(url, {
      headers: {
        Accept: 'application/json',
      },
    });

    console.log('%c===================================================', 'color: #059669; font-weight: bold;');
    console.log('%c📥 [Invoice Print Config] COMPLETE RESPONSE DETAILS:', 'color: #059669; font-weight: bold; font-size: 13px;');
    console.log('Status Code:', response.status, response.statusText);
    console.log('Response Headers:', response.headers);
    console.log('Raw Response Data:', response.data);
    console.log('%c===================================================', 'color: #059669; font-weight: bold;');

    let list: any[] = [];
    if (Array.isArray(response?.data)) {
      list = response.data;
    } else if (response?.data?.data && Array.isArray(response.data.data)) {
      list = response.data.data;
    }

    return list.map((item: any) => ({
      id: Number(item.id),
      clientId: item.clientId !== null && item.clientId !== undefined ? Number(item.clientId) : null,
      clientName: item.clientName || null,
      isGlobal: item.isGlobal !== undefined ? Boolean(item.isGlobal) : item.clientId === null,
      separateBulk: Boolean(item.separateBulk),
      bulkThresholdQuantity: Number(item.bulkThresholdQuantity ?? 11),
      description: item.description || null,
      isActive: item.isActive !== undefined ? Boolean(item.isActive) : true,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    }));
  },

  // 2. Save / Update Configuration (Global or Client-Specific)
  // POST /courier/invoice-print-config
  saveConfig: async (
    payload: InvoicePrintConfigPayload
  ): Promise<InvoicePrintConfigItem> => {
    const url = '/courier/invoice-print-config';
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

    const authHeader = token ? ` \\\n  -H "Authorization: Bearer ${token}"` : ' \\\n  -H "Authorization: Bearer YOUR_TOKEN_HERE"';
    const bodyJson = JSON.stringify(payload, null, 2);

    const swaggerCurl = `curl -X 'POST' \\\n  'https://v2.lakeetech.com${url}' \\\n  -H 'accept: application/json' \\\n  -H 'Content-Type: application/json'${authHeader} \\\n  -d '${JSON.stringify(payload)}'`;
    const localCurl = `curl -X 'POST' \\\n  '${origin}/api/proxy${url}' \\\n  -H 'accept: application/json' \\\n  -H 'Content-Type: application/json'${authHeader} \\\n  -d '${JSON.stringify(payload)}'`;

    console.log('%c===================================================', 'color: #2563eb; font-weight: bold;');
    console.log('%c🚀 [Save Invoice Print Config] REQUEST cURL (Swagger):', 'color: #2563eb; font-weight: bold; font-size: 13px;');
    console.log(swaggerCurl);
    console.log('%c🚀 [Save Invoice Print Config] REQUEST cURL (Local Proxy):', 'color: #0284c7; font-weight: bold; font-size: 12px;');
    console.log(localCurl);
    console.log('Payload Data:', payload);
    console.log('%c===================================================', 'color: #2563eb; font-weight: bold;');

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };

    const response = await axiosInstance.post(url, payload, {
      headers,
    });

    console.log('%c===================================================', 'color: #059669; font-weight: bold;');
    console.log('%c📥 [Save Invoice Print Config] COMPLETE RESPONSE DETAILS:', 'color: #059669; font-weight: bold; font-size: 13px;');
    console.log('Status Code:', response.status, response.statusText);
    console.log('Response Headers:', response.headers);
    console.log('Raw Response Data:', response.data);
    console.log('%c===================================================', 'color: #059669; font-weight: bold;');

    const resData = response?.data?.data || response?.data;
    return resData;
  },

  // 3. Delete Configuration (Optional / Client-Specific Override Removal)
  // DELETE /courier/invoice-print-config/{id}
  deleteConfig: async (id: number): Promise<void> => {
    const url = `/courier/invoice-print-config/${id}`;
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const authHeader = token ? ` \\\n  -H "Authorization: Bearer ${token}"` : '';

    console.log('%c===================================================', 'color: #dc2626; font-weight: bold;');
    console.log(`%c🚀 [Delete Invoice Print Config] DELETE ${url}`, 'color: #dc2626; font-weight: bold;');
    console.log(`curl -X 'DELETE' '${origin}/api/proxy${url}' -H 'accept: application/json'${authHeader}`);
    console.log('%c===================================================', 'color: #dc2626; font-weight: bold;');

    await axiosInstance.delete(url, {
      headers: {
        Accept: 'application/json',
      },
    });
  },

  // 4. Fetch Clients for dropdown
  getClients: async (): Promise<ClientItem[]> => {
    try {
      return await invoiceGroupService.getClients();
    } catch (err) {
      console.error('Failed to fetch clients for invoice print config dropdown:', err);
      return [];
    }
  },
};
